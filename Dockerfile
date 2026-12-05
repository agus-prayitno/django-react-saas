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
ADD ./frontend /app/frontend


RUN pip install -r ./server/requirements.txt
RUN apt-get update && apt-get install -y supervisor gettext gettext-base libgettextpo-dev && \
    apt-get clean && rm -rf /var/cache/apt/* && rm -rf /var/lib/apt/lists/* && rm -rf /tmp/* && \
    mkdir -p /var/log/supervisor


COPY ./python.sh /app/python.sh
COPY ./supervisord.conf /etc/supervisor/conf.d/supervisord.conf
COPY ./celeryd.sh /app/celeryd.sh


CMD ["/usr/bin/supervisord"]


EXPOSE 8000
EXPOSE 9001
EXPOSE 15672
STOPSIGNAL SIGINT