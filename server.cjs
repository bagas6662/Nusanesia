const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const types = {'.html':'text/html; charset=utf-8','.css':'text/css','.js':'text/javascript','.txt':'text/plain'};
const server = http.createServer((req,res)=>{
  const name = new URL(req.url,'http://localhost').pathname.slice(1) || 'index.html';
  const type = types[path.extname(name)];
  if (!type || name !== path.basename(name)) { res.writeHead(404).end(); return; }
  fs.readFile(path.join(__dirname,name),(error,data)=>{
    if(error) res.writeHead(404).end();
    else res.writeHead(200,{'Content-Type':type}).end(data);
  });
});
const mobile = process.argv.includes('--wifi');
const port = Number(process.env.NUSA_PORT || (mobile ? 4189 : 4188));
server.listen(port, mobile ? '0.0.0.0' : '127.0.0.1', () => {
  console.log('Nusanésia · http://127.0.0.1:' + port);
  if (mobile) {
    const interfaces = require('node:os').networkInterfaces();
    for (const addresses of Object.values(interfaces)) {
      for (const address of addresses || []) {
        if (address.family === 'IPv4' && !address.internal) {
          console.log('Ponsel pada Wi-Fi yang sama · http://' + address.address + ':' + port);
        }
      }
    }
  }
});

