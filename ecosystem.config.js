module.exports = {
  apps: [
    {
      name: "marketplace-b",
      script: "src/server.js",
      cwd: __dirname,
      node_args: "--env-file-if-exists=.env --disable-warning=ExperimentalWarning",
      instances: 1,
      exec_mode: "fork",
      autorestart: true,
      max_memory_restart: "300M",
      restart_delay: 2000,
      time: true,
      env: {
        NODE_ENV: "production",
        PORT: 3000,
      },
    },
  ],
};
