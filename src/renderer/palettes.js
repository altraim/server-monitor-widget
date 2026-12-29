const CUSTOM_PALETTE_DEFAULT = {
  cpu: "#7ba39a",
  ram: "#a4977b",
  storage: "#9386a1",
  temp: "#b07f6d",
};

const PALETTES = {
  amoled: {
    name: "AMOLED",
    tint: "#000000",
    colors: { ...CUSTOM_PALETTE_DEFAULT },
  },
  graphite: {
    name: "Graphite",
    tint: "#0b0d11",
    colors: { ...CUSTOM_PALETTE_DEFAULT },
  },
  ocean: {
    name: "Ocean",
    tint: "#07141c",
    colors: {
      cpu: "#59a9c7",
      ram: "#62b7b1",
      storage: "#7f92dc",
      temp: "#d99878",
    },
  },
  emerald: {
    name: "Emerald",
    tint: "#081511",
    colors: {
      cpu: "#62b88a",
      ram: "#8abb78",
      storage: "#5aa6a1",
      temp: "#d6a36c",
    },
  },
  amber: {
    name: "Amber",
    tint: "#17110b",
    colors: {
      cpu: "#dba45f",
      ram: "#c98d63",
      storage: "#b7838b",
      temp: "#e2765f",
    },
  },
  violet: {
    name: "Violet",
    tint: "#120e1b",
    colors: {
      cpu: "#9a8cff",
      ram: "#b58bd9",
      storage: "#7c82df",
      temp: "#e08fb5",
    },
  },
  ice: {
    name: "Ice",
    tint: "#0b1116",
    colors: {
      cpu: "#8fb8d8",
      ram: "#a5c4cc",
      storage: "#9aa9d8",
      temp: "#d4a397",
    },
  },
};

if (typeof module !== "undefined" && module.exports) {
  module.exports = { PALETTES, CUSTOM_PALETTE_DEFAULT };
}
