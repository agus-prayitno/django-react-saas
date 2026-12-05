# Team Sessions Demo Client

## Installation

```
$ npm install
```

## Development
```
$ npm run start:client
```

## Production
```
$ npm run build:client
```

# Docker
Based on. https://gooddebate.org/2019/01/docker-react-and-security/

```
docker build -t app .
```

```
docker run -it \
  -v ${PWD}:/usr/src/app \
  -v /usr/src/app/node_modules \
  -p 1234:1234 \
  --rm \
  app
```
