ARG ALPINE_IMAGE=alpine@sha256:f59abe656b692d901e184be3445e084786602108599d2a51d229c0f5a48c71bf
FROM ${ALPINE_IMAGE} AS java-download
ARG TARGETARCH
RUN apk add --no-cache ca-certificates curl gzip libstdc++ zlib
COPY docker/ /tmp/java-install/
RUN sh /tmp/java-install/install-temurin.sh jdk "$TARGETARCH" /opt/java/jdk \
    && sh /tmp/java-install/install-temurin.sh jre "$TARGETARCH" /opt/java/jre

FROM java-download AS build
ENV JAVA_HOME=/opt/java/jdk
ENV PATH="/opt/java/jdk/bin:${PATH}"
ARG MAVEN_SKIP_TESTS=true

WORKDIR /workspace

COPY .mvn .mvn
COPY mvnw pom.xml ./
COPY src src

RUN chmod +x mvnw \
    && MVNW_REPOURL=https://maven-central.storage-download.googleapis.com/maven2 \
       ./mvnw --settings .mvn/ci.xml -B -DskipTests=${MAVEN_SKIP_TESTS} package

FROM ${ALPINE_IMAGE}

WORKDIR /app

RUN apk upgrade --no-cache \
    && apk add --no-cache ca-certificates tzdata \
        musl-locales musl-locales-lang libstdc++ zlib \
    && addgroup -S -g 10001 appuser \
    && adduser -S -D -u 10001 -G appuser -h /home/appuser appuser

COPY --from=java-download /opt/java/jre /opt/java/openjdk
ENV JAVA_HOME=/opt/java/openjdk
ENV PATH="/opt/java/openjdk/bin:${PATH}"
ENV LANG=en_US.UTF-8 LANGUAGE=en_US:en LC_ALL=en_US.UTF-8

COPY --from=build /workspace/target/*.jar /app/app.jar

ENV JAVA_OPTS=""
EXPOSE 8080

USER appuser

ENTRYPOINT ["sh", "-c", "exec java $JAVA_OPTS -jar /app/app.jar"]
