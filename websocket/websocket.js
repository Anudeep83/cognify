const http  = require('http');
const express = require('express');
const app = express();
const path = require("path");
const {Server} = require('socket.io');

const server = http.createServer(app);

const io = new Server(server);

//socket connection
io.on("connection" , socket => {
    socket.on("user_message" , (message) => {
        io.emit("message" , message);
    })
})

app.use(express.static(path.join( "../public")));

app.get("/", (req,res) => {
   return res.sendFile(path.join("../public/index.html"));
});

server.listen(9000, () => {
    console.log("server runnign on http://localhost/9000")
})