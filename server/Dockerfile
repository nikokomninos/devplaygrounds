FROM eclipse-temurin:25-jdk AS development

RUN apt-get update \
    && apt-get install -y --no-install-recommends curl \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app

COPY . .
RUN sh ./mvnw -B -DskipTests compile

EXPOSE 8080

CMD ["sh", "./mvnw", "spring-boot:run"]
