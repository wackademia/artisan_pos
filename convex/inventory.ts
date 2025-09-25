import { query, mutation } from "./_generated/server";
import { v } from "convex/values";
import { getAuthUserId } from "@convex-dev/auth/server";

// Helper function to check if user is admin
async function isUserAdmin(ctx: any) {
  const userId = await getAuthUserId(ctx);
  if (!userId) {
    return false;
  }
  
  const userRole = await ctx.db
    .query("userRoles")
    .withIndex("by_user", (q: any) => q.eq("userId", userId))
    .unique();
    
  return userRole?.role === "admin";
}

// Generate QR code for a product
export const generateQRCode = mutation({
  args: {
    productId: v.id("products"),
  },
  handler: async (ctx, args) => {
    const isAdmin = await isUserAdmin(ctx);
    if (!isAdmin) {
      throw new Error("Only admins can generate QR codes");
    }

    const product = await ctx.db.get(args.productId);
    if (!product) {
      throw new Error("Product not found");
    }

    // Generate QR code data
    const qrData = JSON.stringify({
      type: "product",
      productId: args.productId,
      name: product.name,
      price: product.price,
      sku: product.sku,
      timestamp: Date.now()
    });

    // Update product with QR code
    await ctx.db.patch(args.productId, {
      qrCode: qrData,
    });

    return { qrCode: qrData };
  },
});

// Update inventory with transaction tracking
export const updateInventory = mutation({
  args: {
    productId: v.id("products"),
    quantity: v.number(),
    type: v.union(
      v.literal("sale"),
      v.literal("restock"),
      v.literal("adjustment"),
      v.literal("return")
    ),
    source: v.union(
      v.literal("pos"),
      v.literal("website"),
      v.literal("manual")
    ),
    notes: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const product = await ctx.db.get(args.productId);
    if (!product) {
      throw new Error("Product not found");
    }

    const previousQuantity = product.quantity;
    let newQuantity: number;

    // Calculate new quantity based on transaction type
    switch (args.type) {
      case "sale":
        newQuantity = Math.max(0, previousQuantity - Math.abs(args.quantity));
        break;
      case "restock":
      case "return":
        newQuantity = previousQuantity + Math.abs(args.quantity);
        break;
      case "adjustment":
        newQuantity = Math.max(0, args.quantity);
        break;
      default:
        throw new Error("Invalid transaction type");
    }

    // Update product quantity
    await ctx.db.patch(args.productId, {
      quantity: newQuantity,
      inStock: newQuantity > 0,
      lastRestocked: args.type === "restock" ? Date.now() : product.lastRestocked,
    });

    // Record transaction
    const userId = await getAuthUserId(ctx);
    await ctx.db.insert("inventoryTransactions", {
      productId: args.productId,
      type: args.type,
      quantity: Math.abs(args.quantity),
      previousQuantity,
      newQuantity,
      source: args.source,
      userId: userId || undefined,
      notes: args.notes,
      timestamp: Date.now(),
    });

    return {
      previousQuantity,
      newQuantity,
      success: true,
    };
  },
});

// Process POS sale with inventory updates
export const processPOSSale = mutation({
  args: {
    items: v.array(v.object({
      productId: v.id("products"),
      quantity: v.number(),
      price: v.number(),
    })),
    paymentMethod: v.union(
      v.literal("cash"),
      v.literal("card"),
      v.literal("digital")
    ),
  },
  handler: async (ctx, args) => {
    let totalAmount = 0;

    // Validate all products and calculate total
    for (const item of args.items) {
      const product = await ctx.db.get(item.productId);
      if (!product) {
        throw new Error(`Product ${item.productId} not found`);
      }
      if (product.quantity < item.quantity) {
        throw new Error(`Insufficient stock for ${product.name}`);
      }
      totalAmount += item.price * item.quantity;
    }

    // Process each item and build sale items with product names
    const saleItems = [];
    for (const item of args.items) {
      const product = await ctx.db.get(item.productId);
      if (!product) continue;
      
      const previousQuantity = product.quantity;
      const newQuantity = previousQuantity - item.quantity;
      
      await ctx.db.patch(item.productId, {
        quantity: newQuantity,
        inStock: newQuantity > 0,
      });

      // Record inventory transaction
       await ctx.db.insert("inventoryTransactions", {
         productId: item.productId,
         type: "sale",
         quantity: item.quantity,
         previousQuantity,
         newQuantity,
         source: "pos",
         userId: undefined,
         timestamp: Date.now(),
       });
      
      // Add to sale items with product name
      saleItems.push({
        productId: item.productId,
        quantity: item.quantity,
        price: item.price,
        productName: product.name,
      });
    }

    // Record POS sale
    const saleId = await ctx.db.insert("posSales", {
      items: saleItems,
      totalAmount,
      paymentMethod: args.paymentMethod,
      cashierId: undefined,
      timestamp: Date.now(),
    });

    return {
      saleId,
      totalAmount,
      success: true,
    };
  },
});

// Get inventory transaction history
export const getInventoryHistory = query({
  args: {
    productId: v.optional(v.id("products")),
    limit: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    try {
      let query = ctx.db.query("inventoryTransactions");
      
      if (args.productId) {
        query = query.filter((q) => q.eq(q.field("productId"), args.productId));
      }
      
      const transactions = await query
        .order("desc")
        .take(args.limit || 50);

      return Promise.all(
        transactions.map(async (transaction) => {
          const product = await ctx.db.get(transaction.productId);
          return {
            ...transaction,
            productName: product?.name || "Unknown Product",
          };
        })
      );
    } catch (error) {
      console.error("Error in getInventoryHistory:", error);
      return [];
    }
  },
});

// Get products with low stock
export const getLowStockProducts = query({
  args: {},
  handler: async (ctx) => {
    try {
      const products = await ctx.db.query("products").collect();
      
      const lowStockProducts = products.filter(product => {
        const minLevel = product.minStockLevel || 5;
        return product.quantity <= minLevel;
      });
      
      // Process image URLs asynchronously
      const productsWithImages = await Promise.all(
        lowStockProducts.map(async (product) => ({
          ...product,
          imageUrl: product.imageId ? await ctx.storage.getUrl(product.imageId) : null,
        }))
      );
      
      return productsWithImages;
    } catch (error) {
      console.error("Error in getLowStockProducts:", error);
      return [];
    }
  },
});

// Get POS sales history
export const getPOSSales = query({
  args: {
    limit: v.optional(v.number()),
    startDate: v.optional(v.number()),
    endDate: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    try {
      let query = ctx.db.query("posSales");
      
      if (args.startDate !== undefined) {
         query = query.filter((q) => q.gte(q.field("timestamp"), args.startDate!));
       }
       if (args.endDate !== undefined) {
         query = query.filter((q) => q.lte(q.field("timestamp"), args.endDate!));
       }
      
      return await query
        .order("desc")
        .take(args.limit || 50);
    } catch (error) {
      console.error("Error in getPOSSales:", error);
      return [];
    }
  },
});