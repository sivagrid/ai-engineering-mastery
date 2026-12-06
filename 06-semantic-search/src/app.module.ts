import { Module } from "@nestjs/common";
import { CORPUS, loadCorpus } from "./corpus/corpus.js";
import { createEmbedder } from "./embeddings/embedders.js";
import { SearchController } from "./search/search.controller.js";
import { EMBEDDER, SearchService } from "./search/search.service.js";

@Module({
  controllers: [SearchController],
  providers: [
    SearchService,
    { provide: CORPUS, useFactory: () => loadCorpus() },
    { provide: EMBEDDER, useFactory: () => createEmbedder() },
  ],
})
export class AppModule {}
