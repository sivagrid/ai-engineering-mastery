# Unsupervised Learning: Clustering and Dimensionality Reduction

Labels are expensive. Unsupervised learning finds structure in unlabeled data. In AI engineering it shows up as
clustering embeddings to discover topics in support tickets, de-duplicating documents before indexing, compressing
vectors, and visualising high-dimensional data.

## k-means clustering

**Goal:** partition `n` points into `k` clusters so that each point is close to its cluster's centre (centroid).
Formally, minimise **inertia**, the sum of squared distances from each point to its assigned centroid.

**Algorithm (Lloyd's):**

1. Initialise `k` centroids.
2. **Assign** each point to the nearest centroid.
3. **Update** each centroid to the mean of its assigned points.
4. Repeat 2–3 until assignments stop changing.

```mermaid
flowchart LR
  A[Initialise k centroids<br/>k-means++] --> B[Assign points to<br/>nearest centroid]
  B --> C[Move centroids to<br/>mean of members]
  C --> D{Any assignment<br/>changed?}
  D -- yes --> B
  D -- no --> E[Return centroids,<br/>labels, inertia]
```

Each step can only lower (or keep) the inertia, so the algorithm always converges. It may converge to a *local*
minimum, though, and that depends on the initialisation.

### k-means++ initialisation

Random initial centroids can land two in the same cluster. k-means++ picks the first centroid at random and each
next one with probability proportional to its squared distance from the nearest centroid already chosen. That
spreads the starting centroids out:

```ts
function initPlusPlus(X: Matrix, k: number, rng: Rng): Matrix {
  const centroids: Matrix = [[...X[rng.int(X.length)]!]];
  while (centroids.length < k) {
    const d2 = X.map((x) => Math.min(...centroids.map((c) => euclidean(x, c) ** 2)));
    let r = rng.next() * d2.reduce((s, v) => s + v, 0);
    let idx = 0;
    for (; idx < d2.length - 1; idx++) { r -= d2[idx]!; if (r <= 0) break; }
    centroids.push([...X[idx]!]);
  }
  return centroids;
}
```

### Choosing k: the elbow method

Inertia always decreases as `k` grows. With `k = n` it is zero. Plot inertia against `k` and look for the "elbow"
where adding clusters stops helping much:

```
k=1  inertia=3325.8   #############################################
k=2  inertia=1763.3   ########################
k=3  inertia=1093.3   ###############
k=4  inertia= 333.3   #####      <- elbow: the data really has 4 blobs
k=5  inertia= 296.2   ####
```

The **silhouette score** is a more principled alternative (exercise 5). It compares each point's average distance to
its own cluster with its distance to the nearest other cluster.

### Limitations

- You must choose `k`.
- It assumes roughly spherical, similarly sized clusters, and fails on two-moons-shaped data.
- It is sensitive to feature scale (standardise first) and to outliers.
- On text embeddings, use cosine distance or L2-normalise the vectors first.

**Alternatives:** DBSCAN/HDBSCAN (density-based, finds arbitrary shapes and noise points, no `k` needed), Gaussian
mixture models (soft assignments), and hierarchical clustering (a dendrogram you can cut at any level).

## Dimensionality reduction

High-dimensional data, such as 1,536-dimensional embeddings, is hard to visualise and expensive to store. Real data
usually lies near a much lower-dimensional surface, so we can compress it.

### Principal Component Analysis (PCA)

PCA finds orthogonal directions (principal components) of maximum variance. Projecting onto the first few keeps
most of the information:

1. Centre the data (subtract the mean).
2. Compute the covariance matrix `C = XᵀX / n`.
3. Find its eigenvectors. The eigenvector with the largest eigenvalue is the direction of most variance.
4. Project: `X_reduced = X · [v₁ … v_m]`.

The *explained variance ratio* tells you how much information each component keeps. PCA is linear, fast and
deterministic, so it is a good first step before clustering.

### t-SNE and UMAP

Non-linear methods for **visualisation**. They preserve local neighbourhoods, so similar points stay close in 2-D.
Distances between far-apart clusters in the plot are not meaningful. Use them to explore embeddings, not as features
for downstream models.

### The curse of dimensionality

As dimensions grow, distances between random points concentrate: everything becomes roughly equally far from
everything else. Exact nearest-neighbour search then degrades towards a linear scan. That motivates approximate
nearest-neighbour indexes such as HNSW (Book 06) and the use of learned embeddings, whose *intrinsic* dimension is
much lower than their nominal size.

## Anomaly detection

Unsupervised methods also flag unusual points: distance to the nearest centroid, low density (isolation forests,
local outlier factor), or high reconstruction error from PCA or an autoencoder. In LLM systems, the same idea
detects out-of-distribution queries that your RAG corpus can't answer.

## Connecting to AI engineering

| Technique | Where you'll use it |
|---|---|
| k-means on embeddings | Topic discovery, dataset curation, IVF vector indexes (Book 06) |
| Nearest neighbours | Semantic search and RAG retrieval |
| PCA / quantization | Shrinking embedding storage |
| Density-based clustering | De-duplicating near-identical chunks before indexing |

## Key takeaways

- k-means alternates assignment and update steps; use k-means++ and the elbow or silhouette to choose `k`.
- PCA compresses data along directions of maximum variance; t-SNE/UMAP are for visualisation only.
- High dimensions break exact nearest-neighbour search, which is why vector databases use approximate indexes.
