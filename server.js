const  express = require("express") ;
const mongoose = require ("mongoose");
const  cors = require("cors");
const  dotenv =  require("dotenv");

dotenv.config();

const app = express();


app.use(cors());
app.use(express.json());

const authRoutes = require("./routes/authRoutes");
const carRoutes = require("./routes/carRoutes");
const bookingRoutes = require("./routes/bookingRoutes");
const hostRoutes = require("./routes/hostRoutes");

app.use("/api/auth", authRoutes);
app.use("/api/cars", carRoutes);
app.use("/api/bookings", bookingRoutes);
app.use("/api/host", hostRoutes);

app.get("/", (req, res) => {
  res.send("API Running...");
});

app.use('/uploads', express.static('uploads'));

mongoose.connect(process.env.MONGO_URI)
.then(()=> console.log("MongoDB Connected"))
.catch(err => console.log(err));

const PORT = process.env.PORT || 5000;
app.listen(PORT, () => console.log(`Server running on ${PORT}`));