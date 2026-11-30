FROM python:3.11-slim

WORKDIR /app

# Copied first so code changes do not reinstall the dependencies
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

# Flask loads the trained model when it starts, so the image needs both
COPY models/ models/
COPY app.py .

# Accept requests from outside the container
ENV FLASK_HOST=0.0.0.0

EXPOSE 5000
CMD ["python", "app.py"]
