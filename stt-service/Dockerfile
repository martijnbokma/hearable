FROM python:3.11-slim

WORKDIR /app

RUN apt-get update && apt-get install -y --no-install-recommends \
    libgomp1 \
    && rm -rf /var/lib/apt/lists/*

COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY app.py correct.py denoise.py filters.py .

ENV STT_HOST=0.0.0.0
ENV STT_PORT=8765
ENV STT_MODEL=small
ENV STT_DEVICE=cpu
ENV STT_COMPUTE_TYPE=int8
ENV STT_THREADS=4

EXPOSE 8765

CMD ["python", "app.py"]
