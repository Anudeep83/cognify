const {parentPort} = require('worker_threads')

const processImage = () => {
    let result = 0
    for(let i = 0 ; i< 10000000 ; i++){
        result += 23
    }
    return result
}

const result = processImage()

parentPort.postMessage(result)