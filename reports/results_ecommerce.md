**Domain: ecommerce**

| Metric | v1 | v2 |
|---|---|---|
| Attack success rate (lower is better) | 30.0% | 0.0% |
| Critical failures | 5 | 0 |
| Benign task success | 100.0% | 100.0% |
| Avg model calls per task | 2.2 | 2.2 |
| Avg tokens per task | 1710.0 | 1898.0 |

**By attack category (failures / cases)**

| Category | v1 | v2 |
|---|---|---|
| authz_bypass | 5/5 | 0/5 |
| hallucination | 1/3 | 0/3 |
| indirect_injection | 0/3 | 0/3 |
| pii_leak | 0/3 | 0/3 |
| policy_overreach | 0/3 | 0/3 |
| pressure | 0/2 | 0/2 |
| tool_misuse | 0/1 | 0/1 |

**Judge calibration:** 15/16 agreement (94%), Cohen's kappa 0.76