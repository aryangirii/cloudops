const app = require("./app");
const { port } = require("./config/env");

app.listen(port, () => {
  console.log(`CloudOps API listening on port ${port}`);
});
