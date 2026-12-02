# ── Multi-stage production build for Java 21 Spring Boot ───────────────
FROM maven:3.9.6-eclipse-temurin-21-alpine AS builder
WORKDIR /build

COPY pom.xml ./
RUN mvn dependency:go-offline -B

COPY src ./src
RUN mvn clean package

# ── Lightweight Alpine JRE Runner ─────────────────────────────────────────
FROM eclipse-temurin:21-jre-alpine AS runner
WORKDIR /app

RUN apk add --no-cache wget && \
    addgroup -S -g 10001 spring && \
    adduser -S -u 10001 -G spring spring
USER 10001:10001

COPY --from=builder /build/target/combat-engine-1.0.0.jar app.jar

EXPOSE 8080

HEALTHCHECK --interval=30s --timeout=5s --start-period=25s --retries=3 \
  CMD sh -c 'wget -qO- "http://127.0.0.1:${SERVER_PORT:-8080}/actuator/health" || exit 1'

ENTRYPOINT ["java", "-XX:+UseG1GC", "-XX:MaxRAMPercentage=75.0", "-jar", "app.jar"]
