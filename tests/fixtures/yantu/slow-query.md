---
title: 慢查询里的那次排序
slug: slow-query
category: 技术
publishedAt: "2025-08-13T09:00:00+08:00"
status: published
---

执行计划里有一次多余的排序，沿着它往上看，才发现索引的顺序写反了。
