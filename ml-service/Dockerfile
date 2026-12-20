FROM python:3.11-slim

WORKDIR /app

# Copied first so code changes do not reinstall the dependencies
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

# The trained model is loaded when the service starts
COPY models/ models/
COPY app.py .

EXPOSE 5000
CMD ["gunicorn", "--bind", "0.0.0.0:5000", "--workers", "1", "--threads", "4", "app:app"]
