FROM scratch
ARG COMMIT
LABEL org.opencontainers.image.revision=${COMMIT}
COPY dist/release /release
CMD ["/unused"]
