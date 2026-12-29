// Root startup entrypoint for cPanel Setup Node.js App (Phusion Passenger)
// Serves both the built React frontend (bylot/dist) and the Express API (/api/*).
module.exports = require("./backend/server");
