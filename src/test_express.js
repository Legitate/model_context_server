import express from 'express';
const app = express();
app.get('/', (req,res)=>res.send('express is working'));
app.listen(3001,()=>console.log('ok at 3001'));

