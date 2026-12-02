const mongoose = require('mongoose');
module.exports = mongoose.model('RateLimit',new mongoose.Schema({_id:String,count:{type:Number,default:0},expiresAt:{type:Date,index:{expires:0}}}), 'facerates');
