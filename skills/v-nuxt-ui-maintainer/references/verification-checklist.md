# `v-nuxt-ui` 维护者验证与发布清单

## 1. 本地四项必跑门禁
```bash
# 1. 单元测试（Node 原生 strip-types 测试运行器）
node --experimental-strip-types --test tests/*.test.mjs tests/unit/*.test.mjs

# 2. ESLint 代码规范检查
./node_modules/.bin/eslint .

# 3. 模块生产构建（failOnWarn: true）
./node_modules/.bin/nuxt-module-build build

# 4. Playground 类型生成与 TypeCheck
./node_modules/.bin/nuxi prepare playground && ./node_modules/.bin/nuxi typecheck playground
```

## 2. 消费端最小依赖契约验证
当改动涉及 `package.json` 依赖分类、`src/module.ts`、`src/registrations/*` 或可选 feature 边界时，运行：
```bash
node scripts/check-consumer.mjs
```
该脚本会将当前包打包为 `.tgz` 并安装到未安装 `@vue-flow/*`、`monaco-editor`、`exceljs` 的最小 Nuxt 宿主中执行 `nuxt typecheck` 与 `nuxt build`，验证可选特性关闭或缺省时零报错，并在退出时自动清理临时目录。
