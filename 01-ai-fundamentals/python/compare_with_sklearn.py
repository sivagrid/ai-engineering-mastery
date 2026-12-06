"""
OPTIONAL — compare the TypeScript implementations with scikit-learn.

Status: NOT executed in the authoring environment (Python was not installed). Written against
scikit-learn 1.x / NumPy 2.x public APIs. Run it yourself to cross-check results.

    python -m venv .venv && .venv\Scripts\activate   (Windows)   |   source .venv/bin/activate
    pip install numpy pandas scikit-learn
    python python/compare_with_sklearn.py
"""
from pathlib import Path

import pandas as pd
from sklearn.cluster import KMeans
from sklearn.datasets import make_blobs, make_moons
from sklearn.linear_model import LinearRegression, LogisticRegression
from sklearn.metrics import accuracy_score, r2_score, roc_auc_score
from sklearn.model_selection import train_test_split
from sklearn.neural_network import MLPClassifier
from sklearn.preprocessing import StandardScaler

DATA = Path(__file__).resolve().parent.parent / "data" / "housing.csv"


def linear() -> None:
    df = pd.read_csv(DATA)
    X, y = df.drop(columns=["price_k"]).values, df["price_k"].values
    X_tr, X_te, y_tr, y_te = train_test_split(X, y, test_size=0.25, random_state=7)
    scaler = StandardScaler().fit(X_tr)
    model = LinearRegression().fit(scaler.transform(X_tr), y_tr)
    print("linear  weights", model.coef_.round(2), "bias", round(model.intercept_, 2))
    print("linear  test R2", round(r2_score(y_te, model.predict(scaler.transform(X_te))), 3))


def logistic() -> None:
    X, y = make_blobs(n_samples=300, centers=[[-1, -1], [1, 1]], cluster_std=1.0, random_state=2)
    X_tr, X_te, y_tr, y_te = train_test_split(X, y, test_size=0.3, random_state=7)
    model = LogisticRegression().fit(X_tr, y_tr)
    print("logistic AUC", round(roc_auc_score(y_te, model.predict_proba(X_te)[:, 1]), 3))


def kmeans() -> None:
    X, _ = make_blobs(n_samples=240, centers=[[0, 0], [5, 5], [0, 5], [5, 0]], cluster_std=0.8, random_state=2)
    for k in range(1, 7):
        print(f"kmeans k={k} inertia={KMeans(n_clusters=k, n_init=10, random_state=5).fit(X).inertia_:.1f}")


def neural() -> None:
    X, y = make_moons(n_samples=300, noise=0.15, random_state=3)
    X_tr, X_te, y_tr, y_te = train_test_split(X, y, test_size=0.3, random_state=7)
    mlp = MLPClassifier(hidden_layer_sizes=(16, 16), max_iter=2000, random_state=1).fit(X_tr, y_tr)
    print("mlp moons test acc", round(accuracy_score(y_te, mlp.predict(X_te)), 3))


if __name__ == "__main__":
    linear()
    logistic()
    kmeans()
    neural()
