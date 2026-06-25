# Bangladesh medicine dataset

Source: [Assorted Medicine Dataset of Bangladesh](https://www.kaggle.com/datasets/ahmedshahriarsakib/assorted-medicine-dataset-of-bangladesh) (Ahmed Shahriar Sakib / medex.com.bd scraper).

Referenced from Kaggle discussion: [All Medicine Data of Bangladesh](https://www.kaggle.com/discussions/general/311821).

Files:
- `medicine.csv` — ~21,700 brand entries (brand, generic, strength, form, manufacturer, price)
- `generic.csv` (optional) — generic → drug class mapping

Import into PostgreSQL:

```bash
npm run db:push
npm run db:import-medicines
```
