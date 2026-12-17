# --- ETAPA 1: Dependencias ---
FROM eclipse-temurin:21-jdk-alpine AS deps
WORKDIR /app

# Copiar Maven y pom.xml
COPY mvnw pom.xml ./
COPY .mvn .mvn
RUN chmod +x mvnw && ./mvnw dependency:go-offline -B

# --- ETAPA 2: Desarrollo (hot reload con Spring Boot DevTools) ---
FROM deps AS dev
COPY src src
RUN ./mvnw compile -q
EXPOSE 8080
CMD ["sh", "-c", "snapshot() { find src -type f -exec stat -c '%Y:%s:%n' {} + 2>/dev/null | sort; }; PREV=$(snapshot); (while true; do sleep 2; CURR=$(snapshot); if [ \"$CURR\" != \"$PREV\" ]; then PREV=\"$CURR\"; echo '[dev] Cambios detectados en src/, recompilando...'; ./mvnw compile -q || true; fi; done) & exec ./mvnw spring-boot:run"]

# --- ETAPA 3: Compilación ---
FROM deps AS build
COPY src src
RUN ./mvnw clean package -DskipTests

# --- ETAPA 4: Ejecución ---
FROM eclipse-temurin:21-jre-alpine AS prod
WORKDIR /app

COPY --from=build /app/target/*.jar app.jar
EXPOSE 8080

ENTRYPOINT ["java", "-jar", "app.jar"]