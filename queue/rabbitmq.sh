#!/usr/bin/env bash

RABBITMQ_USER=${RABBITMQ_USER:-root}
RABBITMQ_PASSWORD=${RABBITMQ_PASSWORD:-toor}
RABBITMQ_TAG=${RABBITMQ_TAG:-administrator}

python check_rabbit_connection.py --server localhost
retVal=$?
while [ $retVal -eq 1 ]
do
   sleep 5
   python check_rabbit_connection.py --server localhost
   retVal=$?
done

rabbitmqctl add_user $RABBITMQ_USER $RABBITMQ_PASSWORD
rabbitmqctl set_user_tags $RABBITMQ_USER $RABBITMQ_TAG
rabbitmqctl set_permissions -p / $RABBITMQ_USER ".*" ".*" ".*"
rabbitmq-plugins enable rabbitmq_management

exit 0