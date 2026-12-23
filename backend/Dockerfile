FROM eclipse-temurin:17-jre-jammy

# Install curl for the HTTP probe and create a dedicated non-root runtime user,
RUN apt-get update \
    && apt-get install -y --no-install-recommends curl \
    && rm -rf /var/lib/apt/lists/* \
    && groupadd --gid 10001 banking \
    && useradd --uid 10001 --gid 10001 --no-create-home --shell /usr/sbin/nologin banking

WORKDIR /app

# Maven builds and tests this executable JAR before Docker packages it.
# Keeping the JAR root-owned prevents the application user from replacing it.
COPY target/banking-app-0.0.1-SNAPSHOT.jar /app/banking-app.jar

USER 10001:10001
EXPOSE 8080

# An unauthenticated request to /api/auth/me should return 401. That checks
# that Spring is listening and its authentication chain is responding.
# Startup schema validation checks the database separately.
HEALTHCHECK --interval=15s --timeout=5s --start-period=60s --retries=3 \
    CMD status="$(curl --silent --show-error --max-time 4 --output /dev/null --write-out '%{http_code}' http://127.0.0.1:8080/api/auth/me)" \
    && [ "$status" = "401" ]

# Exec form lets Java receive Docker's shutdown signal directly.
ENTRYPOINT ["java", "-jar", "/app/banking-app.jar"]
