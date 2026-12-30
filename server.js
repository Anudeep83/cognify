const express = require('express');
const cluster = require('cluster')
const os = require("os");
const app = express()
const {Worker} = require('worker_threads')
const path = require('path')

const processImage = () => {
    let result = 0
    for(let i = 0 ; i< 10000000 ; i++){
        result += 23
    }
    return result
}
app.get('/processimage' , (req,res) => {
    res.send(processImage())
})



app.get('/imageworker' , (req,res) => {
    const worker = new Worker(path.join(__dirname,'./imageWorker.js'))

    worker.on('message',(result) => {
        res.json({result})
    })
    worker.on('error',(error) => {
        res.json(error)
    })
    worker.on('exit', (code) => {
        console.log('Worker exited with code:', code);
    });

})

app.get('/buffer' , (req,res) => {
    const buffer = Buffer.from('Hello World');
    console.log(buffer)
})


if(cluster.isPrimary){
    const cpucount = os.cpus().length
    console.log(cpucount)
    console.log("Primary process:", process.pid);

    for(let i = 0; i < cpucount; i++){
        cluster.fork()
    }

}else{

    app.get('/' , (req,res) => {
        res.send(process.pid)
    })

    app.listen(3000, () => {
        console.log('Server Running on http://localhost:3000')
    })

}

