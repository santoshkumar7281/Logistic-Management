# =====================================================================
# LogiTrack Spring Boot Backend – Multi-Stage Production Dockerfile
# Optimized for Render (512 MB Free Tier), Vercel Containers & Docker
# =====================================================================
FROM eclipse-temurin:21-jdk-alpine AS builder
WORKDIR /workspace

RUN apk add --no-cache maven

COPY pom.xml .
RUN mvn dependency:go-offline -B

COPY src ./src
RUN mvn clean package -DskipTests -B \
    && java -Djarmode=layertools -jar target/*.jar extract --destination /workspace/extracted

FROM eclipse-temurin:21-jre-alpine
WORKDIR /app

RUN mkdir -p /app/uploads /tmp/uploads

COPY --from=builder /workspace/extracted/dependencies/ ./
COPY --from=builder /workspace/extracted/spring-boot-loader/ ./
COPY --from=builder /workspace/extracted/snapshot-dependencies/ ./
COPY --from=builder /workspace/extracted/application/ ./

EXPOSE 8080

HEALTHCHECK --interval=20s --timeout=5s --retries=5 \
  CMD wget -qO- http://localhost:${PORT:-8080}/actuator/health || exit 1

ENTRYPOINT ["java", "-XX:MaxRAMPercentage=65.0", "-XX:InitialRAMPercentage=25.0", "-XX:+UseSerialGC", "-Dspring.jmx.enabled=false", "-Djava.security.egd=file:/dev/./urandom", "-Duser.timezone=UTC", "org.springframework.boot.loader.launch.JarLauncher"]

