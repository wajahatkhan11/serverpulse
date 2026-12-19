module.exports = (api) => {
  const isTest = api.env("test");
  return {
    presets: [
      [
        "@babel/preset-env",
        isTest
          ? { targets: { node: "current" } }
          : { targets: "defaults", modules: false },
      ],
      ["@babel/preset-react", { runtime: "automatic" }],
    ],
  };
};
