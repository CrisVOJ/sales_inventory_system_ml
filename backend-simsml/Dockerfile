# --- ETAPA 1: Compilación ---
FROM eclipse-temurin:21-jdk-alpine AS build
WORKDIR /app

# Copiar Maven y pom.xml
COPY mvnw pom.xml ./
COPY .mvn .mvn
RUN ./mvnw dependency:go-offline -B

# Copiar código y compilar el .jar sin ejecutar tests
COPY src src
RUN ./mvnw clean package -DskipTests

# --- ETAPA 2: Ejecución ---
FROM eclipse-temurin:21-jre-alpine
WORKDIR /app

COPY --from=build /app/target/*.jar app.jar
EXPOSE 8080

ENTRYPOINT ["java", "-jar", "app.jar"]