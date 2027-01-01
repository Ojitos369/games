FROM node:24-alpine
WORKDIR /srv
COPY server.mjs ./
COPY games games
COPY public public
USER node
EXPOSE 8080
CMD ["node","server.mjs"]
