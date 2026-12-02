# =====================================================================
# LogiTrack Spring Boot Backend – Multi-Stage Production Dockerfile
# =====================================================================
FROM eclipse-temurin:21-jdk-alpine AS builder
WORKDIR /workspace

RUN apk add --no-cache maven

COPY pom.xml .
RUN mvn dependency:go-offline -B

COPY src ./src
RUN mvn clean package -DskipTests -B

FROM eclipse-temurin:21-jre-alpine
WORKDIR /app

RUN addgroup -S logitrack && adduser -S logitrack -G logitrack \
    && mkdir -p /app/uploads && chown -R logitrack:logitrack /app

COPY --from=builder /workspace/target/*.jar /app/app.jar

USER logitrack
EXPOSE 8080

HEALTHCHECK --interval=20s --timeout=5s --retries=5 \
  CMD wget -qO- http://localhost:${PORT:-8080}/actuator/health || exit 1

ENTRYPOINT ["java", "-Duser.timezone=UTC", "-jar", "/app/app.jar"]

