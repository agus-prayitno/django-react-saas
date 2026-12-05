#!/bin/bash

: "${IMAGE_REGISTRY:?Set IMAGE_REGISTRY to a registry you own}"

function confirm_image_registration() {
  read -p "Are you sure to register built images? (type y/yes to proceed) " CONFIRM
  if [ "$CONFIRM" == "y" ] || [ "$CONFIRM" == "yes" ]; then
    echo "Start images registrations."
    echo ""
  else
    echo "Image registrations are cancelled."
    echo ""
    exit 0
  fi
}

found_tag=false

read -p "Enter Git Tag to release:" RC

echo "Trying to checkout $RC tag"
git checkout refs/tags/$RC  && found_tag=true

if "${found_tag}" ; then

  echo "cd .."
  cd ..

  echo "**********************************************"
  echo "Building API image..."
  docker build --no-cache -f ./Dockerfile . -t "$IMAGE_REGISTRY/team-sessions-demo-api:$RC" && echo -e "API image is created.\n"

  echo "Building RabbitMQ image..."
  docker build --no-cache -f ./queue/Dockerfile . -t "$IMAGE_REGISTRY/team-sessions-demo-queue:$RC" && echo -e "RabbitMQ image is created.\n"

  cd -

  echo "Checkout back to develop branch."
  git checkout develop

  confirm_image_registration

  echo "Registering new images..."
  docker push "$IMAGE_REGISTRY/team-sessions-demo-api:$RC"
  docker push "$IMAGE_REGISTRY/team-sessions-demo-queue:$RC"
  echo -e "Image registration is completed.\n"

else

  echo "Please create $RC Git tag before executing this script."
  echo "Script execution is aborted."
  exit

fi

echo "**********************************************"
echo "Docker images build is completed successfully."
