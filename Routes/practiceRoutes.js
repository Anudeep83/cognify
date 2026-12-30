const express = require("express");
const router = express.Router();
const bcrypt = require("bcryptjs");
const Practice = require("../SchemaModel/model");
const Data = require("../SchemaModel/dataModel");
const jwt = require("jsonwebtoken");


const authTokenMiddleware = (req,res,next) => {
    let jwtToken;
    const authToken = req.headers['authorization'];
        if(!authToken){
            return res.status(401).json({message:"error while accesing token"});
        }
        jwtToken = authToken.split(" ")[1];

        if(jwtToken == undefined){
           return res.json("invalid authorization");
        }
        
        jwt.verify(jwtToken,"jwtToken" , async (error,payload) => {
            if(error){
                return res.status(401).json("error in authorising")
            }
            next();
        });
        
}

//router.post("/register", async (req, res) => {
//  try {
//    const { name, phoneNo, email, password } = req.body;
//
//    // Check if user already exists
//    const existingUser = await Practice.findOne({ email });
//    if (existingUser) {
//      return res.status(400).json({ message: "Email already registered" });
//    }
//
//    // Hash password
//    const hashedPassword = await bcrypt.hash(password, 10);
//
//    const newUser = await Practice.create({
//      name,
//      phoneNo,
//      email,
//      password: hashedPassword,
//    });
//
//    res.status(201).json({
//      message: "User registered successfully",
//      data: {
//        id: newUser._id,
//        name: newUser.name,
//        email: newUser.email,
//      },
//    });
//  } catch (error) {
//    console.log(error);
//    res.status(500).json({ message: "Error while registering" });
//  }
//});

router.post("/register", async (req,res) => {
    try{
        const{email,password,name,phoneNo} = req.body
        const existingUser = await Practice.findOne({email});
        if(existingUser){
           return res.status(400).json({ message: "User already exists" });
        }
        const hashedPassword = await bcrypt.hash(password, 10);
        const newUser = await Practice.create({
            name,
            phoneNo,
            email,
            password: hashedPassword
        });
        res.status(201).json({
            message: "User registered successfully",
            data:{
            name:newUser.name,
            phoneNo:newUser.phoneNo,
            email:newUser.email
        }})
    }
    catch{
        console.log("error while registering");
        res.status(500).json({message: "error while registering"})
    }
})

router.post("/login", async (req, res) => {
  try {
    const { email, password } = req.body;

    // Find user by email
    const user = await Practice.findOne({ email });
    if (!user) {
      return res.status(400).json({ message: "Invalid email or password" });
    }

    // Compare password
    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) {
      return res.status(400).json({ message: "Invalid email or password" });
    }
    const payload = {email:email}
    const token = jwt.sign(payload,"jwtToken");
    
    res.json({
      message: "Login successful",
      jwtToken : token,
      data: {
        id: user._id,
        name: user.name,
        email: user.email,
      },
    });
    
  } catch (error) {
    console.log(error);
    res.status(500).json({ message: "Error while logging in" });
  }
});

router.post("/add",authTokenMiddleware, async (req, res) => {
    try {
        const newData = await Data.create(req.body);
        res.json({ data: newData, message: "Data Received" });
    }
 
    catch (error) {
        console.log(error);
        res.status(500).json({ message: "Error while adding data" });
    }
});

router.get("/see", async (req, res) => {
  try {
    const allData = await Data.find().select("-password"); // hide password
    res.json(allData);
  } catch (error) {
    console.log(error);
    res.status(500).json({ message: "Error while getting data" });
  }
});

router.put("/update/:id", async (req, res) => {
  try {
    const updatedData = await Data.findByIdAndUpdate(
      req.params.id,
      req.body,
      { new: true }
    );
    if (!updatedData) {
      return res.status(404).json({ message: "Record not found" });
    }
    res.json({ data: updatedData, message: "Data updated successfully" });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Server error" });
  }
});

router.delete("/delete/:id", async (req, res) => {
  try {
    const deletedData = await Data.findByIdAndDelete(req.params.id);
    if (!deletedData) {
      return res.status(404).json({ message: "Record not found" });
    }
    res.json({ data: deletedData, message: "Data deleted successfully" });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Server error" });
  }
});

module.exports = router;