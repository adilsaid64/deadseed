# AWS starts every match from one saved copy of the running server. This base has a version of
# OpenSSL made for that, so copies don't all come up with the same "random" numbers.
FROM public.ecr.aws/lambda/microvms:al2023-minimal
RUN dnf install -y nodejs22 --setopt=install_weak_deps=0 --nodocs && dnf clean all
WORKDIR /app
COPY main.mjs .
ENV NODE_ENV=production
USER nobody
EXPOSE 8080 9000
CMD ["node", "main.mjs"]
