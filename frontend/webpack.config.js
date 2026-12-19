const path = require("path");
const webpack = require("webpack");
const HtmlWebpackPlugin = require("html-webpack-plugin");
const MiniCssExtractPlugin = require("mini-css-extract-plugin");

module.exports = (_env, argv) => {
  const isProd = argv.mode === "production";
  return {
    entry: path.resolve(__dirname, "src", "index.js"),
    output: {
      path: path.resolve(__dirname, "build"),
      filename: isProd ? "static/js/[name].[contenthash:8].js" : "static/js/bundle.js",
      publicPath: "/",
      clean: true,
    },
    resolve: {
      extensions: [".js", ".jsx", ".json"],
    },
    optimization: {
      minimize: false,
      splitChunks: false,
    },
    performance: {
      hints: false,
    },
    module: {
      rules: [
        {
          test: /\.(js|jsx)$/,
          exclude: /node_modules/,
          use: "babel-loader",
        },
        {
          test: /\.css$/,
          use: [
            isProd ? MiniCssExtractPlugin.loader : "style-loader",
            "css-loader",
            "postcss-loader",
          ],
        },
      ],
    },
    plugins: [
      new HtmlWebpackPlugin({
        template: path.resolve(__dirname, "public", "index.html"),
      }),
      new webpack.DefinePlugin({
        "process.env.REACT_APP_API_BASE_URL": JSON.stringify(
          process.env.REACT_APP_API_BASE_URL !== undefined
            ? process.env.REACT_APP_API_BASE_URL
            : "http://localhost:8000"
        ),
      }),
      ...(isProd
        ? [new MiniCssExtractPlugin({ filename: "static/css/[name].[contenthash:8].css" })]
        : []),
    ],
    devServer: {
      port: 3005,
      host: "127.0.0.1",
      historyApiFallback: true,
      hot: true,
      client: {
        overlay: true,
      },
    },
  };
};
