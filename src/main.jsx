import React from "react";
import ReactDOM from "react-dom/client";
import App from "./react/App.jsx";

import "./css/variables.css";
import "./css/global.css";

const root = ReactDOM.createRoot(document.getElementById("root"));

root.render(
  React.createElement(App)
);
