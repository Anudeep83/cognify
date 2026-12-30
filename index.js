const express = require("express");
const cors = require("cors");
const app = express();
const mongoose = require("mongoose");
const dotenv = require("dotenv");

const practiceRoutes = require("./Routes/practiceRoutes")
const Data = require('./SchemaModel/dataModel')

app.use(cors());

dotenv.config();

mongoose.connect(process.env.mongo_uri)
.then(() => {
  console.log("MongooseDB is connected");
})
.catch(() => {
  console.log("error while connecting");
})

app.use(cors());                   
app.use(express.json());

app.use("/app", practiceRoutes);

app.listen(3000, () => {
  console.log("Backend running on http://localhost:3000");
});