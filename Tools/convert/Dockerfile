FROM python:3.11-slim

WORKDIR /app

COPY ./convert .
# The same sign of life and cancellation signal as the video worker
COPY ./video/heartbeat.py ./video/cancellation.py ./

COPY ./utils ./utils
RUN pip install --no-cache-dir -r ./utils/requirements.txt

RUN pip install --no-cache-dir -r requirements.txt

CMD [ "python", "-u", "convert.py" ]
