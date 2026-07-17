FROM node:20-alpine

WORKDIR /app

COPY package*.json ./
RUN npm install --legacy-peer-deps

COPY . .

EXPOSE 3000

# Next.js dev server for real-time development reloading
CMD ["npm", "run", "dev"]
