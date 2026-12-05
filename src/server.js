'use strict';

const http = require('http');

const { PORT } = require('./http-utils');
const { createHttpHandler } = require('./routes');
const { attachRelay } = require('./relay');

const server = http.createServer(createHttpHandler());
attachRelay(server);

server.listen(PORT, () => {
  console.log(`Hearable relay listening on http://localhost:${PORT}`);
});
