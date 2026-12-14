# Node.js 24 rasmiy yengil obrazi (node:sqlite ishlashi uchun)
FROM node:24-slim

# Konteyner ichidagi ishchi papka
WORKDIR /app

# Avval package.json fayllarini nusxalab, kutubxonalarni o'rnatamiz
COPY package*.json ./
RUN npm install --production

# Qolgan barcha loyiha fayllarini ko'chiramiz
COPY . .

# Ilova ishlaydigan port
EXPOSE 3000

# Serverni ishga tushirish buyrug'i
CMD ["npm", "start"]