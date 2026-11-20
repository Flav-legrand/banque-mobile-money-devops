# 1. On part d'une image Python légère
FROM python:3.12-slim
# 2. Dossier de travail dans le conteneur
WORKDIR /code
# 3. On installe les dépendances (couche mise en cache)
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
# 4. On copie le code
COPY app ./app
# 5. Le service écoute sur le port 8000
EXPOSE 8000
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"]
