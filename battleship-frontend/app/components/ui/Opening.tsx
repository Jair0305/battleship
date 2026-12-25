/**
 * La apertura de NightlyGames: dos ojos despiertan, guiñan y se vuelven el logo (4.6 s).
 *
 * Tapa la página una vez por pestaña, al abrir el juego. Un clic, un toque o cualquier tecla la salta. Si el video no
 * puede correr (un iPhone que ahorra batería, una red lenta, movimiento reducido), el logo quieto ocupa su lugar un
 * momento.
 *
 * Para cambiarla basta reemplazar los dos videos de public/brand. Van sin sonido y marcados como sRGB: sin esa marca,
 * Chrome y Safari pintan el negro del video más oscuro que el de la página y se le ven las orillas.
 */

const ID = "nightly-opening";

/**
 * Corre en el navegador como un script dentro de la página, antes de que se pinte: así el juego no asoma primero.
 * El servidor manda el código de esta función, que por eso solo puede usar sus argumentos.
 */
function playOpening(id: string, except: string) {
  try {
    // "off" en localStorage la apaga para siempre; así corren las pruebas del navegador.
    if (localStorage.getItem(id) === "off" || sessionStorage.getItem(id)) return;
  } catch {
    // Sin almacenamiento se ve en cada visita.
  }
  if (new RegExp(except).test(location.pathname)) return;

  const cover = document.createElement("div");
  cover.id = id;
  cover.className = "ui-opening";
  const video = document.createElement("video");
  video.muted = true;
  video.playsInline = true;
  video.disablePictureInPicture = true;
  video.setAttribute("aria-hidden", "true");
  const logo = document.createElement("img");
  logo.alt = "NightlyGames";
  logo.src = "/brand/logo.svg";
  const skip = document.createElement("button");
  skip.type = "button";
  skip.textContent = "Saltar";
  cover.append(video, logo, skip);
  document.documentElement.append(cover);

  let playing = false;
  let left = false;
  const timers: number[] = [];
  const after = (ms: number, run: () => void) => timers.push(window.setTimeout(run, ms));

  const leave = () => {
    if (left) return;
    left = true;
    timers.forEach(clearTimeout);
    window.removeEventListener("keydown", onKey, true);
    cover.dataset.leaving = "";
    window.setTimeout(() => {
      cover.remove();
      cover.dispatchEvent(new Event("close"));
      video.pause();
      URL.revokeObjectURL(video.src);
    }, 380);
  };
  const onKey = (event: KeyboardEvent) => {
    if (event.metaKey || event.ctrlKey || event.altKey || event.key === "Shift") return;
    // La tecla solo salta la apertura: no debe presionar además algo que está detrás.
    event.preventDefault();
    event.stopPropagation();
    leave();
  };
  const showLogo = () => {
    if (playing || left) return;
    playing = true;
    video.remove();
    cover.dataset.still = "";
    after(1500, leave);
  };

  const start = () => {
    try {
      sessionStorage.setItem(id, "1");
    } catch {
      // Da igual: se verá otra vez.
    }
    after(9000, leave);
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return showLogo();
    after(2500, showLogo);
    video.onplaying = () => { playing = true; };
    video.onended = leave;
    video.onerror = showLogo;
    // Se baja entero antes: un iPhone rechaza la dirección de un video que no se le puede dar por partes.
    fetch(matchMedia("(orientation: portrait)").matches ? "/brand/opening-vertical.mp4" : "/brand/opening.mp4")
      .then(answer => (answer.ok ? answer.blob() : Promise.reject(new Error(String(answer.status)))))
      .then(film => {
        if (playing || left) return;
        video.src = URL.createObjectURL(film);
        return video.play();
      })
      .catch(showLogo);
  };

  cover.addEventListener("click", leave);
  cover.addEventListener("wheel", event => event.preventDefault(), { passive: false });
  window.addEventListener("keydown", onKey, true);
  // En una pestaña de fondo espera a que alguien la mire.
  if (document.hidden) document.addEventListener("visibilitychange", start, { once: true });
  else start();
}

/** Va al principio de `<body>`. `except` son las direcciones que nunca tapa: una partida abierta desde su enlace. */
export function Opening({ except }: { except: string }) {
  return <script dangerouslySetInnerHTML={{ __html: `(${playOpening})(${JSON.stringify(ID)},${JSON.stringify(except)})` }} />;
}

/** Para lo que se abre solo al llegar, como un diálogo: espera a que la apertura deje de tapar la página. */
export function afterOpening(run: () => void) {
  const cover = document.getElementById(ID);
  if (cover) cover.addEventListener("close", run, { once: true });
  else run();
}
