const apiModel = require('../SchemaModel/apimodel')
const express = require('express')
const router = express.Router();

router.post('/',async (req,res) => {
    try{
        const {user, text} = req.body
        const newInfo = await apiModel.create({
            user,
            role: 'user',
            text
        })
        res.status(201).json({
            message:'Data added succesfully',
            data:{
                user:newInfo.user,
                modelInfo:newInfo.modelData
            }
        })
    }
    catch(e){
        console.log('Error while storing Data')
        res.status(500).json({message:'Error while storing Data'})
    }
})

module.exports = router
