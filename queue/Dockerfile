# Pull base image
FROM python:3.7-slim

# Set environment varibles
ENV PYTHONDONTWRITEBYTECODE 1
ENV PYTHONUNBUFFERED 1
ENV DEBIAN_FRONTEND noninteractive

# Set work directory
WORKDIR /app

# Install dependencies
RUN pip install --upgrade pip

# Copy project
ADD ./server /app/server

RUN apt-get update && apt-get install -y supervisor gettext gettext-base libgettextpo-dev

RUN pip install -r ./server/requirements.txt
RUN pip install flower
RUN apt-get install -y rabbitmq-server && \
    apt-get clean && rm -rf /var/cache/apt/* && rm -rf /var/lib/apt/lists/* && rm -rf /tmp/* && \
    mkdir -p /var/log/supervisor

COPY ./queue/supervisord.conf /etc/supervisor/conf.d/supervisord.conf
COPY ./queue/rabbitmq.sh /app/rabbitmq.sh
COPY ./queue/check_rabbit_connection.py /app/check_rabbit_connection.py
COPY ./queue/celerybeat.sh /app/celerybeat.sh

CMD ["/usr/bin/supervisord"]

STOPSIGNAL SIGINT