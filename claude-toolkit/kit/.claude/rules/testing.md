---
paths:
  - "test/**/*.ts"
  - "src/**/*.ts"
---

# Testing rules
- Use Vitest (`describe`/`it`/`expect`); never commit `.only`.
- Cover the happy path, one boundary and one error case per function.
- Money assertions use integer cents (`toBe(1999)`), never floats with `toBeCloseTo`.
