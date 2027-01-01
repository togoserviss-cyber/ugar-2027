#!/bin/sh
# Скачивает маленькую модель русского голоса: она вслух читает ники, которых нет в готовых записях.
set -e
mkdir -p models && cd models
[ -f ru/model.onnx ] && exit 0
curl -fsSL https://github.com/k2-fsa/sherpa-onnx/releases/download/tts-models/vits-piper-ru_RU-dmitri-medium.tar.bz2 | tar xj
rm -rf ru && mv vits-piper-ru_RU-dmitri-medium ru && mv ru/ru_RU-dmitri-medium.onnx ru/model.onnx
