const express = require("express");
const cors = require("cors");
const bodyParser = require("body-parser");
const apiRoutes = require("./routes/api");
const webhookRoutes = require("./routes/webhook");
const calendarRoutes = require("./routes/calendar");

const app = express();

// enable all CORS requests for demo
app.use(cors());

app.use(bodyParser.json());

app.use("/api", apiRoutes);
app.use("/api/calendar", calendarRoutes);
app.use("/webhook", webhookRoutes);
// Calendar event webhooks from Recall.ai come to this path
app.use("/webhook/calendar", calendarRoutes);

app.listen(3000, () => console.log("Listening on port 3000."));
