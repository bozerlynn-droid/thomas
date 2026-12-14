// Edit this list to update the catalogue. Keep SKUs unique, use USD price strings,
// and verify product details, photos, and stock before publishing.
const STORE_INVENTORY = [
  {
    sku: "TES-001",
    name: "Harman Kardon Onyx Studio 9 Portable Bluetooth Speaker",
    category: "gadgets",
    description: "Portable Bluetooth speaker by Harman Kardon.",
    specifications: ["Portable Bluetooth speaker", "Brand: Harman Kardon", "Model: Onyx Studio 9"],
    price: "$299.99",
    stock: "in_stock",
    image: "assets/speakerportable.jpg",
    imageAlt: "Portable Bluetooth Speaker"
  },
  {
    sku: "TES-002",
    name: "2.4 GHz Wireless Optical Pen Mouse",
    category: "gadgets",
    description: "Compact ergonomic pointer for compatible PCs and laptops.",
    specifications: ["2.4 GHz wireless connection", "Optical tracking", "Pen-style pointer"],
    price: "$24.99",
    stock: "in_stock",
    image: "assets/pen.jpg",
    imageAlt: "Wireless Optical Pen Mouse"
  },
  {
    sku: "TES-003",
    name: "WowWee MINTiD Dog-E Interactive Robot Dog Toy",
    category: "gadgets",
    description: "Remote-control robotic companion toy. Ask us about available variants.",
    specifications: ["Interactive robotic dog toy", "Brand: WowWee", "Model: MINTiD Dog-E"],
    price: "$89.99",
    stock: "out_of_stock",
    image: "assets/dog.webp",
    imageAlt: "Interactive Robot Dog Toy"
  },
  {
    sku: "TES-004",
    name: "Tomahawk Power Commercial Hand Push Floor Sweeper",
    category: "home",
    description: "Commercial hand-push floor sweeper by Tomahawk Power.",
    specifications: ["Manual hand-push floor sweeper", "Commercial-use product", "Brand: Tomahawk Power"],
    price: "$529.99",
    stock: "in_stock",
    image: "assets/sweeper.avif",
    imageAlt: "Hand Push Floor Sweeper"
  },
  {
    sku: "TES-005",
    name: "300 ml Wood-Grain Ultrasonic Aroma Diffuser",
    category: "home",
    description: "300 ml wood-grain ultrasonic aroma diffuser.",
    specifications: ["300 ml capacity", "Ultrasonic diffuser", "Wood-grain finish"],
    price: "$29.99",
    stock: "in_stock",
    image: "assets/humidifier.png",
    imageAlt: "Wood-grain ultrasonic aroma diffuser"
  },
  {
    sku: "TES-006",
    name: "LED Levitating Globe with Magnetic Suspension Base",
    category: "gadgets",
    description: "LED globe with magnetic suspension base.",
    specifications: ["LED globe", "Magnetic suspension base"],
    price: "$89.99",
    stock: "in_stock",
    image: "assets/led.avif",
    imageAlt: "Floating LED Globe"
  },
  {
    sku: "TES-007",
    name: "Vivitar Skyhawk 2.7K HD Foldable Drone with GPS & Live Video",
    category: "gadgets",
    description: "Foldable 2.7K HD drone with GPS and live video. Check local flight rules before use.",
    specifications: ["2.7K HD camera", "Foldable design", "GPS and live video"],
    price: "$129.99",
    stock: "in_stock",
    image: "assets/drone.jpg",
    imageAlt: "Folding HD Camera Drone"
  },
  {
    sku: "TES-008",
    name: "Shenmoyl Tulip Small Table Lamp, 5200mAh Cordless Touch Control Mini Table Lamp with 3 Color Temps",
    category: "home",
    description: "Cordless touch-control mini lamp with three color-temperature settings.",
    specifications: ["5200 mAh battery", "Cordless touch control", "Three color-temperature settings"],
    price: "$31.99",
    stock: "in_stock",
    image: "assets/lamp.jpeg",
    imageAlt: "Decorative LED Table Lamp"
  },
  {
    sku: "TES-009",
    name: "TCW61 | Tapo Indoor/Outdoor Wi-Fi Home Security Camera with Night Vision",
    category: "home",
    description: "Wi-Fi home security camera with night vision.",
    specifications: ["Model: TCW61 (as listed)", "Indoor/outdoor Wi-Fi camera", "Night vision"],
    price: "$33.99",
    stock: "in_stock",
    image: "assets/camera.jpeg",
    imageAlt: "Indoor Wi-Fi Monitoring Camera"
  },
  {
    sku: "TES-010",
    name: "Functional Trainer Accessories Kit",
    category: "fitness",
    description: "Everyday fitness essentials for home workouts and active routines.",
    specifications: ["Functional trainer accessory kit", "For home workout routines"],
    price: "$179.99",
    stock: "in_stock",
    image: "assets/fitness.avif",
    imageAlt: "Workout and Training Accessories"
  },
  {
    sku: "TES-011",
    name: "Home Gym Storage Rack",
    category: "fitness",
    description: "Storage rack for home gym equipment.",
    specifications: ["Home gym equipment storage rack"],
    price: "$49.99",
    stock: "in_stock",
    image: "assets/gym.jpg",
    imageAlt: "Home Workout Equipment"
  },
   {
    sku: "TEST-0043",
    name: "BALLPOINT PEN BLACK BOX OF 50 BIRO",
    category: "home",
    description: "Black ballpoint pens in a box of 50.",
    specifications: ["Ballpoint pens", "Black ink", "Box of 50"],
    price: "$1",
    stock: "in_stock",
    image: "assets/images.jpeg",
    imageAlt: "Black Ballpoint Pens"
  },

];

globalThis.STORE_INVENTORY = STORE_INVENTORY;
if (typeof module !== "undefined" && module.exports) module.exports = STORE_INVENTORY;
