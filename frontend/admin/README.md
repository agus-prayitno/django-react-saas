# Team Sessions Demo Admin

## Installation

```
$ npm install
```

## Development
```
$ npm run start:admin
```

## Production
```
$ npm run build:admin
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
  -p 1235:1235 \
  --rm \
  app
```
