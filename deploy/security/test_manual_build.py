"""Exercise the manual build with an isolated fake Docker daemon."""
import json
import os
from pathlib import Path
import shutil
import subprocess
import tarfile
import tempfile
import unittest

DEPLOY = Path(__file__).resolve().parents[1]

FAKE_DOCKER = '''#!/usr/bin/env python3
import json, os, sys
from pathlib import Path
p=Path(os.environ['TEST_STATE']); s=json.loads(p.read_text()); args=sys.argv[1:]
s['events'].append(args)
code=0
if args[:2]==['buildx','inspect']: print('memory="4g"')
elif args[:2]==['buildx','build'] and args[-1].endswith('battleship-frontend'):
    context=Path(args[-1])
    s['modes']={str(f.relative_to(context)): oct(f.stat().st_mode & 0o777) for f in [context, *context.rglob('*')]}
elif args[:2]==['image','inspect']: print('sha256:built-here')
elif args[:2]==['run','-d']: print('site')
elif args[:2]==['exec','site']: code=0 if s['starts'] else 1
elif args[:1]==['inspect']: print('false')
p.write_text(json.dumps(s))
sys.exit(code)
'''


def as_git_archive(entry):
    entry.mode = 0o775 if entry.isdir() else 0o664
    return entry


@unittest.skipUnless(os.name == "posix", "Linux build script")
class ManualBuildTests(unittest.TestCase):
    def build(self, starts=True):
        temporary = tempfile.TemporaryDirectory(prefix="battleship-build-test-")
        self.addCleanup(temporary.cleanup)
        root = Path(temporary.name)
        revision = "a" * 40
        candidate = root / "incoming" / revision
        candidate.mkdir(parents=True)
        (root / "build").mkdir()

        code = root / "code"
        (code / "battleship-frontend" / "public").mkdir(parents=True)
        (code / "battleship-frontend" / "next.config.mjs").write_text("export default {}\n")
        (code / "battleship-frontend" / "public" / "logo.svg").write_text("<svg/>\n")
        (code / "deploy" / "security").mkdir(parents=True)
        shutil.copy(DEPLOY / "security" / "verify-site-starts.sh", code / "deploy" / "security")
        (code / "deploy" / "security" / "scan-images.sh").write_text("exit 0\n")
        for name in ["verify-next-vendor.py", "verify-java-trust.py"]:
            (code / "deploy" / "security" / name).write_text("")
        with tarfile.open(candidate / "source.tar.gz", "w:gz") as archive:
            for part in code.iterdir():
                archive.add(part, part.name, filter=as_git_archive)

        state = root / "state.json"
        state.write_text(json.dumps({"events": [], "modes": {}, "starts": starts}))
        binary = root / "bin"
        binary.mkdir()
        for name, body in [("docker", FAKE_DOCKER), ("uname", "#!/bin/sh\necho aarch64\n"), ("sleep", "#!/bin/sh\n"),
                           ("df", "#!/bin/sh\nprintf 'Avail\\n99999999\\n'\n")]:
            (binary / name).write_text(body)
            (binary / name).chmod(0o755)
        script = root / "build.sh"
        script.write_text((DEPLOY / "migration" / "build-phosrvr.sh").read_text().replace("/opt/battleship", str(root)))
        result = subprocess.run(["bash", str(script), revision], cwd=root, text=True, capture_output=True, timeout=30,
                                env={**os.environ, "PATH": str(binary) + os.pathsep + os.environ["PATH"],
                                     "TEST_STATE": str(state), "NIGHTLY_BUILD_LOCKED": "1"})
        return result, json.loads(state.read_text()), candidate / "verified-images.txt"

    def test_the_application_user_can_read_what_goes_into_the_image(self):
        result, state, verified = self.build()
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertEqual(state["modes"], {".": "0o755", "public": "0o755",
                                          "public/logo.svg": "0o644", "next.config.mjs": "0o644"})
        self.assertEqual(len(verified.read_text().splitlines()), 4)
        self.assertIn(["rm", "-f", "site"], state["events"])

    def test_a_site_that_does_not_start_is_never_marked_as_verified(self):
        result, state, verified = self.build(starts=False)
        self.assertNotEqual(result.returncode, 0)
        self.assertIn("The site does not start", result.stderr)
        self.assertFalse(verified.exists())
        self.assertIn(["rm", "-f", "site"], state["events"])


if __name__ == "__main__":
    unittest.main()
