import base from "@turbo-shop/config/eslint/base";

export default [...base, { ignores: ["playwright-report/**", "test-results/**"] }];
