const { getDefaultConfig } = require("expo/metro-config");
const path = require("path");

const projectRoot = __dirname;
const workspaceRoot = path.resolve(projectRoot, "..");

const config = getDefaultConfig(projectRoot);

// Allow Metro to resolve framework-independent validation, types, and math helpers from ../src
config.watchFolders = [path.resolve(workspaceRoot, "src")];
config.resolver.nodeModulesPaths = [path.resolve(projectRoot, "node_modules")];
config.resolver.extraNodeModules = {
  zod: path.resolve(projectRoot, "node_modules/zod"),
};

module.exports = config;
