const { Client } = require('@elastic/elasticsearch');

class ElasticsearchService {
  constructor() {
    this.client = new Client({
      node: process.env.ELASTICSEARCH_URL || 'http://localhost:9200',
      auth: {
        username: process.env.ELASTICSEARCH_USERNAME || 'elastic',
        password: process.env.ELASTICSEARCH_PASSWORD || 'changeme'
      }
    });
  }

  // Initialize indices
  async initializeIndices() {
    try {
      // Create spare parts index
      await this.createSparePartsIndex();
      
      // Create mechanics index
      await this.createMechanicsIndex();
      
      // Create service requests index
      await this.createServiceRequestsIndex();
      
      console.log('Elasticsearch indices initialized successfully');
    } catch (error) {
      console.error('Elasticsearch initialization error:', error);
    }
  }

  // Create spare parts index
  async createSparePartsIndex() {
    const indexName = 'spare-parts';
    
    try {
      const exists = await this.client.indices.exists({ index: indexName });
      if (exists) return;

      await this.client.indices.create({
        index: indexName,
        body: {
          mappings: {
            properties: {
              name: { type: 'text', analyzer: 'standard' },
              partNumber: { type: 'keyword' },
              category: { type: 'keyword' },
              brand: { type: 'keyword' },
              company: { type: 'keyword' },
              description: { type: 'text', analyzer: 'standard' },
              price: { type: 'float' },
              stock: { type: 'integer' },
              rating: { type: 'float' },
              tags: { type: 'keyword' },
              compatibility: {
                type: 'nested',
                properties: {
                  make: { type: 'keyword' },
                  model: { type: 'keyword' },
                  year: { type: 'keyword' }
                }
              },
              specifications: {
                type: 'nested',
                properties: {
                  label: { type: 'keyword' },
                  value: { type: 'text' }
                }
              },
              createdAt: { type: 'date' },
              updatedAt: { type: 'date' }
            }
          },
          settings: {
            number_of_shards: 1,
            number_of_replicas: 0
          }
        }
      });
    } catch (error) {
      console.error('Create spare parts index error:', error);
    }
  }

  // Create mechanics index
  async createMechanicsIndex() {
    const indexName = 'mechanics';
    
    try {
      const exists = await this.client.indices.exists({ index: indexName });
      if (exists) return;

      await this.client.indices.create({
        index: indexName,
        body: {
          mappings: {
            properties: {
              userId: { type: 'keyword' },
              name: { type: 'text', analyzer: 'standard' },
              email: { type: 'keyword' },
              phone: { type: 'keyword' },
              specialties: { type: 'keyword' },
              experience: { type: 'integer' },
              hourlyRate: { type: 'float' },
              minPrice: { type: 'float' },
              rating: { type: 'float' },
              location: {
                type: 'geo_point'
              },
              availability: {
                properties: {
                  isAvailable: { type: 'boolean' },
                  workingHours: {
                    properties: {
                      start: { type: 'keyword' },
                      end: { type: 'keyword' }
                    }
                  },
                  workingDays: { type: 'keyword' }
                }
              },
              isVerified: { type: 'boolean' },
              createdAt: { type: 'date' },
              updatedAt: { type: 'date' }
            }
          },
          settings: {
            number_of_shards: 1,
            number_of_replicas: 0
          }
        }
      });
    } catch (error) {
      console.error('Create mechanics index error:', error);
    }
  }

  // Create service requests index
  async createServiceRequestsIndex() {
    const indexName = 'service-requests';
    
    try {
      const exists = await this.client.indices.exists({ index: indexName });
      if (exists) return;

      await this.client.indices.create({
        index: indexName,
        body: {
          mappings: {
            properties: {
              customerId: { type: 'keyword' },
              mechanicId: { type: 'keyword' },
              serviceType: { type: 'keyword' },
              vehicle: {
                properties: {
                  make: { type: 'keyword' },
                  model: { type: 'keyword' },
                  year: { type: 'integer' },
                  color: { type: 'keyword' },
                  plateNumber: { type: 'keyword' }
                }
              },
              issue: { type: 'text', analyzer: 'standard' },
              details: { type: 'text', analyzer: 'standard' },
              location: {
                type: 'geo_point'
              },
              status: { type: 'keyword' },
              pricing: {
                properties: {
                  customerOffer: { type: 'float' },
                  mechanicPrice: { type: 'float' },
                  finalPrice: { type: 'float' }
                }
              },
              createdAt: { type: 'date' },
              updatedAt: { type: 'date' }
            }
          },
          settings: {
            number_of_shards: 1,
            number_of_replicas: 0
          }
        }
      });
    } catch (error) {
      console.error('Create service requests index error:', error);
    }
  }

  // Index spare part
  async indexSparePart(part) {
    try {
      await this.client.index({
        index: 'spare-parts',
        id: part._id.toString(),
        body: {
          name: part.name,
          partNumber: part.partNumber,
          category: part.category,
          brand: part.brand,
          company: part.company,
          description: part.description,
          price: part.price,
          stock: part.stock,
          rating: part.rating.average,
          tags: part.tags,
          compatibility: part.compatibility,
          specifications: part.specifications,
          createdAt: part.createdAt,
          updatedAt: part.updatedAt
        }
      });
    } catch (error) {
      console.error('Index spare part error:', error);
    }
  }

  // Index mechanic
  async indexMechanic(mechanic) {
    try {
      await this.client.index({
        index: 'mechanics',
        id: mechanic._id.toString(),
        body: {
          userId: mechanic.user._id.toString(),
          name: mechanic.user.name,
          email: mechanic.user.email,
          phone: mechanic.user.phone,
          specialties: mechanic.specialties,
          experience: mechanic.experience,
          hourlyRate: mechanic.hourlyRate,
          minPrice: mechanic.minPrice,
          rating: mechanic.rating.average,
          location: mechanic.user.location.coordinates,
          availability: mechanic.availability,
          isVerified: mechanic.isVerified,
          createdAt: mechanic.createdAt,
          updatedAt: mechanic.updatedAt
        }
      });
    } catch (error) {
      console.error('Index mechanic error:', error);
    }
  }

  // Index service request
  async indexServiceRequest(serviceRequest) {
    try {
      await this.client.index({
        index: 'service-requests',
        id: serviceRequest._id.toString(),
        body: {
          customerId: serviceRequest.customer.toString(),
          mechanicId: serviceRequest.mechanic ? serviceRequest.mechanic.toString() : null,
          serviceType: serviceRequest.serviceType,
          vehicle: serviceRequest.vehicle,
          issue: serviceRequest.issue,
          details: serviceRequest.details,
          location: serviceRequest.location.coordinates,
          status: serviceRequest.status,
          pricing: serviceRequest.pricing,
          createdAt: serviceRequest.createdAt,
          updatedAt: serviceRequest.updatedAt
        }
      });
    } catch (error) {
      console.error('Index service request error:', error);
    }
  }

  // Search spare parts
  async searchSpareParts(query, filters = {}) {
    try {
      const searchBody = {
        query: {
          bool: {
            must: []
          }
        },
        sort: [],
        from: filters.from || 0,
        size: filters.size || 20
      };

      // Text search
      if (query) {
        searchBody.query.bool.must.push({
          multi_match: {
            query: query,
            fields: ['name^3', 'description^2', 'brand', 'company', 'tags'],
            type: 'best_fields',
            fuzziness: 'AUTO'
          }
        });
      }

      // Filters
      if (filters.category) {
        searchBody.query.bool.filter = searchBody.query.bool.filter || [];
        searchBody.query.bool.filter.push({
          term: { category: filters.category }
        });
      }

      if (filters.brand) {
        searchBody.query.bool.filter = searchBody.query.bool.filter || [];
        searchBody.query.bool.filter.push({
          term: { brand: filters.brand }
        });
      }

      if (filters.minPrice || filters.maxPrice) {
        searchBody.query.bool.filter = searchBody.query.bool.filter || [];
        const priceRange = {};
        if (filters.minPrice) priceRange.gte = filters.minPrice;
        if (filters.maxPrice) priceRange.lte = filters.maxPrice;
        searchBody.query.bool.filter.push({
          range: { price: priceRange }
        });
      }

      if (filters.inStock) {
        searchBody.query.bool.filter = searchBody.query.bool.filter || [];
        searchBody.query.bool.filter.push({
          range: { stock: { gt: 0 } }
        });
      }

      // Sorting
      if (filters.sortBy === 'price-asc') {
        searchBody.sort.push({ price: { order: 'asc' } });
      } else if (filters.sortBy === 'price-desc') {
        searchBody.sort.push({ price: { order: 'desc' } });
      } else if (filters.sortBy === 'rating') {
        searchBody.sort.push({ rating: { order: 'desc' } });
      } else {
        searchBody.sort.push({ createdAt: { order: 'desc' } });
      }

      const response = await this.client.search({
        index: 'spare-parts',
        body: searchBody
      });

      return {
        hits: response.body.hits.hits.map(hit => ({
          _id: hit._id,
          ...hit._source
        })),
        total: response.body.hits.total.value,
        took: response.body.took
      };
    } catch (error) {
      console.error('Search spare parts error:', error);
      return { hits: [], total: 0, took: 0 };
    }
  }

  // Search nearby mechanics
  async searchNearbyMechanics(location, filters = {}) {
    try {
      const searchBody = {
        query: {
          bool: {
            must: [
              {
                geo_distance: {
                  distance: filters.maxDistance || '50km',
                  location: {
                    lat: location.lat,
                    lon: location.lng
                  }
                }
              }
            ],
            filter: [
              { term: { 'availability.isAvailable': true } },
              { term: { isVerified: true } }
            ]
          }
        },
        sort: [
          {
            _geo_distance: {
              location: {
                lat: location.lat,
                lon: location.lng
              },
              order: 'asc',
              unit: 'km'
            }
          }
        ],
        from: filters.from || 0,
        size: filters.size || 20
      };

      // Specialty filter
      if (filters.specialties && filters.specialties.length > 0) {
        searchBody.query.bool.filter.push({
          terms: { specialties: filters.specialties }
        });
      }

      // Price filter
      if (filters.maxPrice) {
        searchBody.query.bool.filter.push({
          range: { minPrice: { lte: filters.maxPrice } }
        });
      }

      const response = await this.client.search({
        index: 'mechanics',
        body: searchBody
      });

      return {
        hits: response.body.hits.hits.map(hit => ({
          _id: hit._id,
          distance: hit.sort[0],
          ...hit._source
        })),
        total: response.body.hits.total.value,
        took: response.body.took
      };
    } catch (error) {
      console.error('Search nearby mechanics error:', error);
      return { hits: [], total: 0, took: 0 };
    }
  }

  // Search service requests
  async searchServiceRequests(query, filters = {}) {
    try {
      const searchBody = {
        query: {
          bool: {
            must: []
          }
        },
        sort: [{ createdAt: { order: 'desc' } }],
        from: filters.from || 0,
        size: filters.size || 20
      };

      // Text search
      if (query) {
        searchBody.query.bool.must.push({
          multi_match: {
            query: query,
            fields: ['issue^3', 'details^2', 'vehicle.make', 'vehicle.model'],
            type: 'best_fields',
            fuzziness: 'AUTO'
          }
        });
      }

      // Filters
      if (filters.customerId) {
        searchBody.query.bool.filter = searchBody.query.bool.filter || [];
        searchBody.query.bool.filter.push({
          term: { customerId: filters.customerId }
        });
      }

      if (filters.mechanicId) {
        searchBody.query.bool.filter = searchBody.query.bool.filter || [];
        searchBody.query.bool.filter.push({
          term: { mechanicId: filters.mechanicId }
        });
      }

      if (filters.status) {
        searchBody.query.bool.filter = searchBody.query.bool.filter || [];
        searchBody.query.bool.filter.push({
          term: { status: filters.status }
        });
      }

      if (filters.serviceType) {
        searchBody.query.bool.filter = searchBody.query.bool.filter || [];
        searchBody.query.bool.filter.push({
          term: { serviceType: filters.serviceType }
        });
      }

      const response = await this.client.search({
        index: 'service-requests',
        body: searchBody
      });

      return {
        hits: response.body.hits.hits.map(hit => ({
          _id: hit._id,
          ...hit._source
        })),
        total: response.body.hits.total.value,
        took: response.body.took
      };
    } catch (error) {
      console.error('Search service requests error:', error);
      return { hits: [], total: 0, took: 0 };
    }
  }

  // Delete document
  async deleteDocument(index, id) {
    try {
      await this.client.delete({
        index: index,
        id: id
      });
    } catch (error) {
      console.error('Delete document error:', error);
    }
  }

  // Update document
  async updateDocument(index, id, body) {
    try {
      await this.client.update({
        index: index,
        id: id,
        body: {
          doc: body
        }
      });
    } catch (error) {
      console.error('Update document error:', error);
    }
  }

  // Get suggestions
  async getSuggestions(query, field, index) {
    try {
      const response = await this.client.search({
        index: index,
        body: {
          suggest: {
            suggestion: {
              prefix: query,
              completion: {
                field: field,
                size: 10
              }
            }
          }
        }
      });

      return response.body.suggest.suggestion[0].options.map(option => ({
        text: option.text,
        score: option.score
      }));
    } catch (error) {
      console.error('Get suggestions error:', error);
      return [];
    }
  }

  // Health check
  async healthCheck() {
    try {
      const response = await this.client.cluster.health();
      return {
        status: response.body.status,
        nodes: response.body.number_of_nodes,
        indices: response.body.number_of_data_nodes
      };
    } catch (error) {
      console.error('Elasticsearch health check error:', error);
      return { status: 'red', nodes: 0, indices: 0 };
    }
  }
}


// Turn every method into a quiet no-op so callers work unchanged when the
// optional backing service isn't configured (it is optional per SETUP_GUIDE).
const disabledService = (Klass, name) => {
  const stub = {};
  Object.getOwnPropertyNames(Klass.prototype)
    .filter((m) => m !== 'constructor')
    .forEach((m) => { stub[m] = async () => null; });
  stub.healthCheck = async () => ({ status: 'disabled', service: name });
  stub.getStats = async () => ({ status: 'disabled', service: name });
  stub.enabled = false;
  return stub;
};

module.exports = process.env.ELASTICSEARCH_URL ? new ElasticsearchService() : disabledService(ElasticsearchService, 'elasticsearch');

